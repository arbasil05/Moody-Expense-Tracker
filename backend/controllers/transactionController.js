import {
  createTransaction,
  deleteTransaction,
  getTransactionById,
  getTransactions,
  updateTransaction,
} from '../services/transactionService.js';

export async function create(req, res, next) {
  try {
    const transaction = await createTransaction(req.user._id, req.body);
    res.status(201).json({
      success: true,
      message: 'Transaction created successfully',
      data: { transaction },
    });
  } catch (error) {
    next(error);
  }
}

export async function list(req, res, next) {
  try {
    const result = await getTransactions(req.user._id, req.query);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getById(req, res, next) {
  try {
    const transaction = await getTransactionById(req.user._id, req.params.id);
    res.status(200).json({
      success: true,
      data: { transaction },
    });
  } catch (error) {
    next(error);
  }
}

export async function update(req, res, next) {
  try {
    const transaction = await updateTransaction(req.user._id, req.params.id, req.body);
    res.status(200).json({
      success: true,
      message: 'Transaction updated successfully',
      data: { transaction },
    });
  } catch (error) {
    next(error);
  }
}

export async function remove(req, res, next) {
  try {
    const result = await deleteTransaction(req.user._id, req.params.id);
    res.status(200).json({
      success: true,
      message: 'Transaction deleted successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
